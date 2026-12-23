/**
 * A cone penetration test as a line: resistance to the right, depth downwards.
 * GEF files write the depth below ground level as either sign. `verticalCode` is no help, it only
 * names the reference of the ground level, so the deepest sample tells which way is down.
 */
export function cptChart(samples: number[][]) {
  const deepest = samples.reduce((far, [depth]) => (Math.abs(depth) > Math.abs(far) ? depth : far), 0);
  const down = deepest < 0 ? -1 : 1;
  const maxDepth = Math.abs(deepest);
  const maxCone = samples.reduce((most, [, cone]) => Math.max(most, cone), 1);
  return {
    maxDepth,
    maxCone,
    points: samples
      .map(([depth, cone]) => `${40 + (cone / maxCone) * 560},${30 + ((depth * down) / (maxDepth || 1)) * 220}`)
      .join(" "),
  };
}
