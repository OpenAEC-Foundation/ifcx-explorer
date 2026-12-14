import { elementStorey, isReferenceElement } from "./model-elements";
import { validateDisplayRegion, type DisplayRegion } from "./room-region";
import { projectIndex, type Project, type Node } from "./project";
export type RoomMember = {
  element: string;
  role: string;
  evidence: string;
  samples: number;
  minDistanceM: number;
};
export type SpaceContext = {
  version: 1;
  status: "derived-spatial-context";
  room: string;
  drawing: string;
  annotation: string;
  registration: string;
  anchor: number[];
  sourcePositionMm: number[];
  focusBounds: number[][];
  radiusM: number;
  method: string;
  members: RoomMember[];
  displayRegion?: DisplayRegion;
};
const roles = new Set([
  "wall",
  "door",
  "window",
  "glazing",
  "frame",
  "facade",
  "floor",
  "ceiling",
]);
const indexes = new WeakMap<
  Project,
  { byRoom: Map<string, Node[]>; byElement: Map<string, Set<string>> }
>();
function index(p: Project) {
  let v = indexes.get(p);
  if (v) return v;
  v = { byRoom: new Map(), byElement: new Map() };
  for (const n of Object.values(p.nodes)) {
    const c = n.attributes["openaec::spaceContext"];
    if (
      !c ||
      typeof c !== "object" ||
      Array.isArray(c) ||
      typeof c.room !== "string" ||
      !Array.isArray(c.members)
    )
      continue;
    const group = v.byRoom.get(c.room) ?? [];
    group.push(n);
    v.byRoom.set(c.room, group);
    for (const m of c.members) {
      if (!m || typeof m.element !== "string") continue;
      const rooms = v.byElement.get(m.element) ?? new Set();
      rooms.add(c.room);
      v.byElement.set(m.element, rooms);
    }
  }
  indexes.set(p, v);
  return v;
}
export function roomContext(
  p: Project,
  path: string,
): SpaceContext | undefined {
  const group = index(p).byRoom.get(path);
  if (
    group?.length === 1 &&
    p.warnings.some(
      (w) => w.code === "STALE_DERIVATION" && w.node === group[0].path,
    )
  )
    return undefined;
  return group?.length === 1
    ? group[0].attributes["openaec::spaceContext"]
    : undefined;
}
export function selectionPaths(
  p: Project | undefined,
  path: string,
): Set<string> {
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const child of Object.values(p?.nodes[id]?.children ?? {}))
      if (child) visit(child);
  };
  visit(path);
  if (p) for (const m of roomContext(p, path)?.members ?? []) visit(m.element);
  return seen;
}
export function roomsForElement(p: Project, path: string): Node[] {
  const rooms = new Set<string>();
  for (const id of selectionPaths(p, path))
    for (const room of index(p).byElement.get(id) ?? []) rooms.add(room);
  return [...rooms]
    .map((id) => p.nodes[id])
    .filter((n) => n && roomContext(p, n.path))
    .sort((a, b) => a.path.localeCompare(b.path));
}
export function validateSpaceContext(
  p: Project,
  path: string,
  value: any,
): asserts value is SpaceContext {
  const bad = (): never => {
    throw new Error("Ongeldige viewer-invoer: spaceContext");
  };
  const finite = (n: any, min = -Infinity, max = Infinity) =>
    typeof n === "number" && Number.isFinite(n) && n >= min && n <= max
      ? n
      : bad();
  const vector = (a: any, len: number) => {
    if (!Array.isArray(a) || a.length !== len) bad();
    a.forEach((n: any) => finite(n));
  };
  const ref = (s: any, kind: string) =>
    typeof s === "string" && p.nodes[s]?.attributes[kind] ? s : bad();
  const c = value;
  if (
    !c ||
    typeof c !== "object" ||
    Array.isArray(c) ||
    c.version !== 1 ||
    c.status !== "derived-spatial-context"
  )
    bad();
  ref(c.room, "openaec::space");
  ref(c.drawing, "openaec::drawing");
  ref(c.registration, "openaec::spaceRegistration");
  const outgoing = projectIndex(p).outgoing;
  const contextLinks = outgoing.get(path) ?? [];
  if (
    typeof c.annotation !== "string" ||
    p.nodes[c.annotation]?.attributes["openaec::drawingRef"] !== c.drawing ||
    !(outgoing.get(c.annotation) ?? []).some(
      (l) => l.target === c.room && l.relation === "annotates",
    )
  )
    bad();
  if (
    p.nodes[c.registration].attributes["openaec::spaceRegistration"].drawing !==
    c.drawing
  )
    bad();
  if (
    typeof c.method !== "string" ||
    !c.method.length ||
    c.method.length > 4000
  )
    bad();
  if (c.displayRegion !== undefined) {
    validateDisplayRegion(c.displayRegion);
    if (
      typeof c.displayRegion.partition !== "string" ||
      p.nodes[c.displayRegion.partition]?.attributes["openaec::annotation"]
        ?.kind !== "room-display-partition" ||
      !contextLinks.some(
        (l) => l.target === c.displayRegion.partition && l.relation === "usesPartition",
      )
    )
      bad();
    if (Math.abs(c.displayRegion.origin[2] - c.anchor[2] - 0.035) > 0.001)
      bad();
  }
  vector(c.anchor, 3);
  vector(c.sourcePositionMm, 2);
  finite(c.radiusM, 0.5, 30);
  if (!Array.isArray(c.focusBounds) || c.focusBounds.length !== 2) bad();
  c.focusBounds.forEach((a: any) => vector(a, 3));
  for (let i = 0; i < 3; i++)
    if (
      c.focusBounds[0][i] >= c.focusBounds[1][i] ||
      c.anchor[i] < c.focusBounds[0][i] ||
      c.anchor[i] > c.focusBounds[1][i] ||
      c.focusBounds[1][i] - c.focusBounds[0][i] > 60
    )
      bad();
  const matrix =
    p.nodes[c.registration].attributes["openaec::spaceRegistration"]
      .sourceToModelXY;
  if (!Array.isArray(matrix) || matrix.length !== 2) bad();
  for (let i = 0; i < 2; i++) {
    vector(matrix[i], 3);
    if (
      Math.abs(
        matrix[i][0] * c.sourcePositionMm[0] +
          matrix[i][1] * c.sourcePositionMm[1] +
          matrix[i][2] -
          c.anchor[i],
      ) > 0.001
    )
      bad();
  }
  const placement =
    p.nodes[c.annotation].attributes["ifccad::geom::placement"]?.origin;
  vector(placement, 3);
  if (
    !placement ||
    Math.hypot(
      placement[0] - c.sourcePositionMm[0],
      placement[1] - c.sourcePositionMm[1],
    ) > 0.001
  )
    bad();
  if (!Array.isArray(c.members) || !c.members.length || c.members.length > 5000)
    bad();
  const associations = contextLinks.filter((l) => l.relation === "associates");
  const linkedMembers = new Set(associations.map((l) => l.target));
  const ids = new Set();
  for (const m of c.members) {
    if (!m || typeof m !== "object" || Array.isArray(m)) bad();
    if (typeof m.element !== "string" || !isReferenceElement(p.nodes[m.element])) bad();
    if (
      ids.has(m.element) ||
      !roles.has(m.role) ||
      !["section-rays", "projected-surface"].includes(m.evidence) ||
      !Number.isSafeInteger(m.samples) ||
      m.samples < 1 ||
      m.samples > 10000
    )
      bad();
    ids.add(m.element);
    finite(m.minDistanceM, 0, 30);
    if (
      ["floor", "ceiling"].includes(m.role) !==
      (m.evidence === "projected-surface")
    )
      bad();
    const n = p.nodes[m.element];
    if (
      m.evidence === "section-rays" &&
      elementStorey(p, n) !==
        p.nodes[c.room].attributes["openaec::space"].storey
    )
      bad();
    if (!linkedMembers.has(m.element)) bad();
  }
  if (
    associations.length !== ids.size ||
    !contextLinks.some(
      (l) => l.target === c.room && l.relation === "contextFor",
    ) ||
    index(p).byRoom.get(c.room)?.length !== 1
  )
    bad();
}
export function validateSpaceRegistration(p: Project, v: any): void {
  const bad = (): never => {
    throw new Error("Ongeldige viewer-invoer: spaceRegistration");
  };
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    v.version !== 1 ||
    v.status !== "checked-shared-element-placement-controls" ||
    !p.nodes[v.drawing]?.attributes["openaec::drawing"] ||
    !Array.isArray(v.controls) ||
    v.controls.length < 3 ||
    v.controls.length > 1000 ||
    v.controlCount !== v.controls.length ||
    typeof v.maxResidualM !== "number" ||
    !Number.isFinite(v.maxResidualM) ||
    v.maxResidualM < 0 ||
    v.maxResidualM > 0.00001
  )
    bad();
  if (
    JSON.stringify(v.sourceToModelXY) !==
    JSON.stringify([
      [0, -0.001, 0],
      [0.001, 0, 0],
    ])
  )
    bad();
  let residual = 0,
    area = 0;
  const seen = new Set();
  for (const c of v.controls) {
    if (
      !c ||
      seen.has(c.element) ||
      !isReferenceElement(p.nodes[c.element]) ||
      !Array.isArray(c.sourceMm) ||
      c.sourceMm.length !== 2 ||
      !Array.isArray(c.modelM) ||
      c.modelM.length !== 2 ||
      [...c.sourceMm, ...c.modelM].some(
        (n) => typeof n !== "number" || !Number.isFinite(n),
      )
    )
      bad();
    seen.add(c.element);
    const actual = p.nodes[c.element].attributes["openaec::sourcePlacement"];
    if (
      !Array.isArray(actual) ||
      actual.length !== 4 ||
      actual.some(
        (r: any) =>
          !Array.isArray(r) ||
          r.length !== 4 ||
          r.some((n: any) => typeof n !== "number" || !Number.isFinite(n)),
      )
    )
      bad();
    if (
      Math.hypot(actual[0][3] - c.modelM[0], actual[1][3] - c.modelM[1]) >
      0.00001
    )
      bad();
    residual = Math.max(
      residual,
      Math.hypot(
        -c.sourceMm[1] / 1000 - c.modelM[0],
        c.sourceMm[0] / 1000 - c.modelM[1],
      ),
    );
  }
  const o = v.controls[0].sourceMm;
  for (const a of v.controls)
    for (const b of v.controls)
      area = Math.max(
        area,
        Math.abs(
          (a.sourceMm[0] - o[0]) * (b.sourceMm[1] - o[1]) -
            (a.sourceMm[1] - o[1]) * (b.sourceMm[0] - o[0]),
        ),
      );
  if (
    area < 1e6 ||
    residual > 0.00001 ||
    Math.abs(residual - v.maxResidualM) > 0.000001
  )
    bad();
}

export function roomContextStale(p: Project, path: string): boolean {
  const group = index(p).byRoom.get(path);
  return !!group?.some((n) =>
    p.warnings.some((w) => w.code === "STALE_DERIVATION" && w.node === n.path),
  );
}
export function roomDisplayPaths(
  p: Project,
  selected: string,
  visible: Iterable<string>,
  filter: { storey?: string; category?: string; query?: string } = {},
): Set<string> {
  const result = new Set(visible);
  const context = roomContext(p, selected);
  if (
    context &&
    !filter.category &&
    !filter.query &&
    (!filter.storey ||
      filter.storey === p.nodes[selected].attributes["openaec::space"].storey)
  )
    for (const id of selectionPaths(p, selected))
      if (isReferenceElement(p.nodes[id])) result.add(id);
  return result;
}

/** Semantic membership stays intact; whole shared slabs must not masquerade as a room area. */
export function roomHighlightPaths(
  p: Project | undefined,
  path: string,
  selection = selectionPaths(p, path),
): Set<string> {
  if (!p) return selection;
  const c = roomContext(p, path);
  if (!c) return selection;
  const all = new Set(selection);
  for (const m of c.members)
    if (m.role === "floor" || m.role === "ceiling")
      for (const id of selectionPaths(p, m.element)) all.delete(id);
  return all;
}
export function activeDisplayRegion(
  p: Project,
  path: string,
): DisplayRegion | undefined {
  // The display partition depends on neighboring rooms as well as this room's members.
  if (p.warnings.some((w) => w.code === "STALE_DERIVATION")) return undefined;
  return roomContext(p, path)?.displayRegion;
}
