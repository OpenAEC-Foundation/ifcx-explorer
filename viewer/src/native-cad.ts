import { tr } from "./i18n";
import type { Project } from "./project";
import { validateCadMappings, type CadDocument } from "./cad-state";
export type NativeCadDescriptor = {
  name: string;
  sha256: string;
  data?: string;
  rich: boolean;
};
export type NativeCadSource = NativeCadDescriptor & { data: string };
export type NativeCadDocument = CadDocument & {
  format: "IFCX";
  name: string;
  diagnostics: { code: string; message: string; action: string }[];
};
export async function prepareNativeCad(
  source: NativeCadSource,
  project: Project,
  sheet: string,
  open: (name: string, bytes: Uint8Array) => Promise<any> = openInWorker,
): Promise<NativeCadDocument> {
  assertNativeCadSource(source, project, sheet);
  const bytes = Uint8Array.from(atob(source.data), (c) => c.charCodeAt(0));
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== source.sha256)
    throw Error(tr("IFCX-bestand wijkt af van de gecontroleerde pakketbytes."));
  const result = await open(source.name, bytes);
  if (
    result.failure ||
    result.validation?.strictAvailable !== true ||
    result.validation?.status !== "valid"
  )
    throw Error(
      result.failure?.message ?? tr("Native IFCX-validatie niet geslaagd."),
    );
  return documentFromNativePreview(
    source,
    project,
    sheet,
    result.preview,
    "pinnedStudioIfcxImport",
  );
}

export function assertNativeCadSource(
  source: NativeCadSource,
  project: Project,
  sheet: string,
): void {
  // The drawing root also fingerprints the legacy DXF cache. Only stale native
  // drawing objects indicate outdated model-derived IFCX geometry/annotations.
  if (
    project.warnings.some(
      (w) =>
        w.code === "STALE_DERIVATION" &&
        w.node &&
        project.nodes[w.node]?.attributes["openaec::drawingRef"] === sheet,
    )
  )
    throw Error(
      tr(
        "Verouderde IFCX-afleiding; het gebouwmodel is gewijzigd. Genereer de tekening opnieuw.",
      ),
    );
  if (
    !source ||
    typeof source.name !== "string" ||
    !source.name.endsWith(".ifcx") ||
    /[\\/\u0000-\u001f]/.test(source.name) ||
    typeof source.data !== "string" ||
    source.data.length > 90 * 1024 * 1024 ||
    !/^[a-f0-9]{64}$/.test(source.sha256)
  )
    throw Error(tr("Geen geldig zelfstandig IFCX-tekenbestand beschikbaar."));
}

/** Validate the report from the import that opened the actual Studio document. */
export function qualifyNativeCadImport(
  source: NativeCadSource,
  project: Project,
  sheet: string,
  result: any,
): NativeCadDocument {
  assertNativeCadSource(source, project, sheet);
  if (
    !result ||
    result.sourceSha256 !== source.sha256 ||
    result.validation?.strictAvailable !== true ||
    result.validation?.status !== "valid"
  )
    throw Error(
      tr(
        "Studio heeft geen geldige import van exact deze IFCX-bron bevestigd.",
      ),
    );
  return documentFromNativePreview(
    source,
    project,
    sheet,
    result,
    "actualStudioIfcxImport",
  );
}

function documentFromNativePreview(
  source: NativeCadSource,
  project: Project,
  sheet: string,
  preview: any,
  qualification: string,
): NativeCadDocument {
  const map = preview?.viewerSelection;
  if (
    preview?.backend !== "opencaddocument" ||
    map?.format !== "ifccad" ||
    map.qualification !== qualification ||
    !Array.isArray(map.entities)
  )
    throw Error(
      preview?.failure?.message ??
        tr("Native IFCX-importkoppelingen zijn niet beschikbaar."),
    );
  const mappings = map.entities.map((m: any) => ({
    entity: m.path,
    handle: m.handle,
    layout: m.layout,
  }));
  validateCadMappings(mappings, project, sheet);
  const diagnostics = preview.diagnostics ?? [];
  if (
    !Array.isArray(diagnostics) ||
    diagnostics.some(
      (d: any) =>
        !d ||
        typeof d.code !== "string" ||
        typeof d.message !== "string" ||
        typeof d.action !== "string",
    )
  )
    throw Error(tr("Ongeldige native importmeldingen."));
  return {
    format: "IFCX",
    name: source.name,
    sha256: source.sha256,
    data: source.data,
    mappings,
    diagnostics,
  };
}

function openInWorker(name: string, bytes: Uint8Array): Promise<any> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./native-cad.worker.ts", import.meta.url),
      { type: "module" },
    );
    const finish = (error?: unknown, result?: any) => {
      clearTimeout(timer);
      worker.terminate();
      error ? reject(error) : resolve(result);
    };
    const timer = setTimeout(
      () => finish(Error(tr("Native IFCX-opening duurde te lang."))),
      240000,
    );
    worker.onmessage = (event) =>
      event.data.error
        ? finish(Error(tr(event.data.error)))
        : finish(undefined, event.data);
    worker.onerror = (event) => finish(Error(event.message));
    worker.postMessage({ name, bytes }, [bytes.buffer as ArrayBuffer]);
  });
}
