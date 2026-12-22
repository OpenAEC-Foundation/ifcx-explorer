// Shared by the Node release builder and the browser. Keep this module standalone.
export const repository = "OpenAEC-Foundation/ifcx-schema";
export const release = "2026.52.0"; // compatibility selection for IFC, USD and the built-in examples
export const releaseNumber =
  /^\d{4}\.(?:[1-9]|[1-4]\d|5[0-3])\.(?:0|[1-9]\d{0,7})$/;
export const schemaUri = (version: string) =>
  `https://github.com/${repository}/releases/download/v${version}/openaec.ifcx`;
export const maxSchemaBytes = 8 * 1024 * 1024;

export function schemaDefinitions(
  raw: unknown,
  version: string,
): Record<string, unknown> {
  const record = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (
    !releaseNumber.test(version) ||
    !record(raw) ||
    !record(raw.header) ||
    raw.header.id !== schemaUri(version) ||
    raw.header.dataVersion !== version ||
    (raw.header.openaecSchema !== undefined &&
      raw.header.openaecSchema !== version) ||
    !record(raw.schemas) ||
    !Object.keys(raw.schemas).length ||
    Object.keys(raw.schemas).length > 20000 ||
    !Array.isArray(raw.data) ||
    raw.data.length ||
    !Array.isArray(raw.imports) ||
    raw.imports.length
  )
    throw Error("Invalid OpenAEC schema v" + version);
  return raw.schemas;
}
