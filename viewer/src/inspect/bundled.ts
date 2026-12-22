// Offline development fixtures. The publication build supplies the release catalog.
import { release } from "./schema-source";
export const bundled = new Map([
  [release, new URL("./samples/openaec.ifcx", import.meta.url)],
  ["2026.52.1", new URL("./samples/openaec-2026.52.1.ifcx", import.meta.url)],
]);
