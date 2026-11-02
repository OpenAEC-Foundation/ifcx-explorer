export type DisplayRegion = {
  version: 1;
  status: "derived-display-region";
  cellSizeM: number;
  origin: number[];
  runs: number[][];
  cellCount: number;
  viewAreaM2: number;
  method?: string;
  partition?: string;
};
export function validateDisplayRegion(
  value: any,
): asserts value is DisplayRegion {
  const bad = (): never => {
    throw new Error("Ongeldige viewer-invoer: spaceContext.displayRegion");
  };
  const finite = (v: any) => typeof v === "number" && Number.isFinite(v);
  const r = value;
  if (
    !r ||
    typeof r !== "object" ||
    Array.isArray(r) ||
    r.version !== 1 ||
    r.status !== "derived-display-region" ||
    !finite(r.cellSizeM) ||
    r.cellSizeM < 0.05 ||
    r.cellSizeM > 0.5 ||
    !Array.isArray(r.origin) ||
    r.origin.length !== 3 ||
    r.origin.some((n: any) => !finite(n) || Math.abs(n) > 10000) ||
    !Array.isArray(r.runs) ||
    !r.runs.length ||
    r.runs.length > 5000
  )
    bad();
  let count = 0,
    prevY = -1,
    prevEnd = -1;
  for (const a of r.runs) {
    if (
      !Array.isArray(a) ||
      a.length !== 3 ||
      a.some((n: any) => !Number.isSafeInteger(n) || n < 0 || n > 2048)
    )
      bad();
    const [y, x0, x1] = a;
    if (x1 <= x0 || y < prevY || (y === prevY && x0 < prevEnd)) bad();
    prevEnd = x1;
    prevY = y;
    count += x1 - x0;
  }
  if (
    count > 200000 ||
    r.cellCount !== count ||
    !finite(r.viewAreaM2) ||
    Math.abs(r.viewAreaM2 - count * r.cellSizeM * r.cellSizeM) > 0.000001 ||
    (r.method !== undefined &&
      (typeof r.method !== "string" || r.method.length > 2000))
  )
    bad();
}
export function regionGeometry(r: DisplayRegion): number[] {
  const [ox, oy, z] = r.origin,
    s = r.cellSizeM;
  const points: number[] = [];
  for (const [y, x0, x1] of r.runs) {
    const a = ox + x0 * s,
      b = ox + x1 * s,
      c = oy + y * s,
      d = c + s;
    points.push(a, c, z, b, c, z, b, d, z, a, c, z, b, d, z, a, d, z);
  }
  return points;
}
export function regionBounds(r: DisplayRegion, anchor: number[]): number[][] {
  const s = r.cellSizeM;
  return [
    [
      Math.min(...r.runs.map((a) => r.origin[0] + a[1] * s), anchor[0]),
      Math.min(...r.runs.map((a) => r.origin[1] + a[0] * s), anchor[1]),
      anchor[2] - 0.25,
    ],
    [
      Math.max(...r.runs.map((a) => r.origin[0] + a[2] * s), anchor[0]),
      Math.max(...r.runs.map((a) => r.origin[1] + (a[0] + 1) * s), anchor[1]),
      anchor[2] + 3,
    ],
  ];
}
