import { tr } from "./i18n";
import type { Project } from "./project";
export type Mapping = { entity: string; handle: string; layout: string };
export type CadDocument = { sha256: string; data: string; mappings: Mapping[] };
export type Preview = CadDocument & {
  format: "DXF";
  lengthUnit: "mm";
  encoding: "base64";
  sha256: string;
  data: string;
  mappings: Mapping[];
};
export function assertCadCacheCurrent(p: Project, sheet: string): void {
  if (p.nodes[sheet]?.attributes["ifccad::drawing"]?.lengthUnit !== "mm")
    throw Error(
      tr("CAD-bron heeft een andere eenheid; genereer de preview opnieuw."),
    );
  if (p.warnings.some((w) => w.code === "STALE_DERIVATION" && w.node === sheet))
    throw Error(
      tr(
        "Verouderde CAD-weergave; de bron is gewijzigd. Genereer de tekening opnieuw.",
      ),
    );
}
export function validateCadPreview(
  v: any,
  p: Project,
  sheet: string,
): asserts v is Preview {
  const fail = (): never => {
    throw Error(tr("Ongeldige CAD-preview of objectkoppeling"));
  };
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    v.format !== "DXF" ||
    v.lengthUnit !== "mm" ||
    v.encoding !== "base64" ||
    typeof v.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(v.sha256) ||
    typeof v.data !== "string" ||
    !v.data.length ||
    v.data.length > 32 * 1024 * 1024 ||
    v.data.length % 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(v.data) ||
    !Array.isArray(v.mappings) ||
    !v.mappings.length ||
    v.mappings.length > 50000
  )
    fail();
  validateCadMappings(v.mappings, p, sheet);
}
export function validateCadMappings(
  mappings: any,
  p: Project,
  sheet: string,
): asserts mappings is Mapping[] {
  const fail = (): never => {
    throw Error(tr("Ongeldige CAD-objectkoppeling"));
  };
  if (!Array.isArray(mappings) || !mappings.length || mappings.length > 50000)
    fail();
  const layouts = new Set([
    "Model",
    ...Object.entries(p.nodes)
      .filter(([path]) => path.startsWith(sheet + "/layout/"))
      .map(([, n]) => n.attributes["ifccad::layout"]?.name)
      .filter((name): name is string => typeof name === "string"),
  ]);
  const handles = new Set(),
    entities = new Set();
  for (const m of mappings) {
    if (
      !m ||
      typeof m !== "object" ||
      typeof m.entity !== "string" ||
      !Object.hasOwn(p.nodes, m.entity) ||
      p.nodes[m.entity].attributes["openaec::drawingRef"] !== sheet ||
      !p.nodes[m.entity].attributes["ifccad::entity"] ||
      typeof m.handle !== "string" ||
      !/^[1-9A-F][0-9A-F]{0,15}$/.test(m.handle) ||
      !layouts.has(m.layout) ||
      handles.has(m.handle) ||
      entities.has(m.entity)
    )
      fail();
    handles.add(m.handle);
    entities.add(m.entity);
  }
}
export function mappedSelection(
  v: CadDocument,
  p: Project,
  selected: string,
  detail: string,
): Mapping | undefined {
  const sources = new Set(
    p.links.filter((l) => l.target === selected).map((l) => l.source),
  );
  const detailSources = new Set(
    p.links.filter((l) => l.target === detail).map((l) => l.source),
  );
  const detailMapping =
    v.mappings.find((m) => m.entity === detail) ??
    v.mappings.find((m) => detailSources.has(m.entity));
  if (detailMapping) return detailMapping;
  // A source room without an annotation on this sheet must not highlight an old wall.
  if (p.nodes[detail]?.attributes["openaec::space"]) return;
  return v.mappings.find((m) => sources.has(m.entity));
}
/** Select the complete representation of a model object, within one native space. */
export function mappedSelections(
  v: CadDocument,
  p: Project,
  selected: string,
  detail: string,
): Mapping[] {
  const exact = v.mappings.find((m) => m.entity === detail);
  if (exact) return [exact];
  const sourcesFor = (target: string) =>
    new Set(
      p.links
        .filter(
          (l) =>
            l.target === target &&
            ["depicts", "annotates", "drawingCandidate"].includes(l.relation),
        )
        .map((l) => l.source),
    );
  const forTarget = (target: string) => {
    const sources = sourcesFor(target);
    return v.mappings.filter((m) => sources.has(m.entity));
  };
  let mappings = forTarget(detail);
  if (!mappings.length && !p.nodes[detail]?.attributes["openaec::space"])
    mappings = forTarget(selected);
  const layout =
    mappings.find((m) => m.layout === "Model")?.layout ?? mappings[0]?.layout;
  return mappings.filter((m) => m.layout === layout);
}
export function nativeSelection(
  v: CadDocument,
  handles: readonly string[],
  layout: string,
): string | undefined {
  if (
    handles.length !== 1 ||
    typeof handles[0] !== "string" ||
    !/^[a-fA-F0-9]{1,16}$/.test(handles[0])
  )
    return;
  const handle = handles[0].toUpperCase().replace(/^0+(?=[0-9A-F])/, "");
  return v.mappings.find((m) => m.handle === handle && m.layout === layout)
    ?.entity;
}
type Session = {
  replaceGenerated: (data: string, name: string) => Promise<any>;
  selectGenerated: (handles: string[], layout?: string) => Promise<any>;
};
/** One cache open per identity; invalidation fences late results and selection loops. */
export class CadDocumentController {
  private revision = 0;
  private opened = "";
  private opening: Promise<any> | undefined;
  private selection = "";
  constructor(private session: Session) {}
  invalidate() {
    this.revision++;
  }
  async show(v: CadDocument, name: string, mapping?: Mapping) {
    const revision = ++this.revision;
    if (this.opened !== v.sha256) {
      this.opened = v.sha256;
      this.selection = "";
      this.opening = this.session.replaceGenerated(v.data, name).catch((e) => {
        this.opened = "";
        throw e;
      });
    }
    await this.opening;
    if (revision !== this.revision) return;
    const signature = mapping ? mapping.layout + ":" + mapping.handle : "";
    if (signature !== this.selection) {
      await this.session.selectGenerated(
        mapping ? [mapping.handle] : [],
        mapping?.layout,
      );
      if (revision === this.revision) this.selection = signature;
    }
  }
}
