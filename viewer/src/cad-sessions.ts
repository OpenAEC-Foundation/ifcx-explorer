import type { CadDocument, Mapping } from "./cad-state";
type Requested = Mapping | Mapping[];
const signatureFor = (handles: readonly string[], layout?: string) =>
  handles.length
    ? JSON.stringify([
        layout,
        [...handles]
          .map((h) => h.toUpperCase().replace(/^0+(?=[0-9A-F])/, ""))
          .sort(),
      ])
    : "";
export type WorkspaceAck = { documentId: number; ifcxImport?: unknown };
type WorkspaceSession = {
  activateGenerated(
    key: string,
    data: string,
    name: string,
  ): Promise<WorkspaceAck>;
  selectGenerated(
    handles: string[],
    layout?: string,
    focus?: boolean,
  ): Promise<unknown>;
};
/** A single native runtime, with selection state scoped to each cached document. */
export class CadWorkspaceController {
  private revision = 0;
  private readyKey = "";
  private queue: Promise<unknown> = Promise.resolve();
  private documents = new Map<string, number>();
  private selections = new Map<string, string>();
  constructor(private session: WorkspaceSession) {}
  invalidate() {
    this.revision++;
    this.readyKey = "";
  }
  accepts(key: string, documentId?: number) {
    return (
      this.readyKey === key &&
      (documentId === undefined || this.documents.get(key) === documentId)
    );
  }
  keyForDocument(documentId: number): string | undefined {
    const keys = [...this.documents].filter(([, id]) => id === documentId);
    return keys.length === 1 ? keys[0][0] : undefined;
  }
  adopt(
    key: string,
    documentId: number,
    handles: readonly string[],
    layout: string,
  ) {
    this.invalidate();
    this.documents.set(key, documentId);
    this.selections.set(key, signatureFor(handles, layout));
    this.readyKey = key;
  }
  preload(
    key: string,
    drawing: Pick<CadDocument, "data" | "sha256">,
    name: string,
    allowed: () => boolean,
    qualify: (ack: WorkspaceAck) => void,
  ): Promise<boolean> {
    const revision = this.revision;
    const operation = this.queue.then(async () => {
      if (revision !== this.revision || !allowed()) return false;
      const ack = await this.session.activateGenerated(key, drawing.data, name);
      if (!Number.isSafeInteger(ack.documentId) || ack.documentId <= 0)
        throw Error("Native CAD document was not confirmed");
      qualify(ack);
      this.documents.set(key, ack.documentId);
      return true;
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
  show(
    key: string,
    drawing: Pick<CadDocument, "data" | "sha256">,
    name: string,
    requested?: Requested | ((ack: WorkspaceAck) => Requested | undefined),
    focus = false,
  ): Promise<void> {
    const revision = ++this.revision;
    this.readyKey = "";
    const operation = this.queue.then(async () => {
      if (revision !== this.revision) return;
      const ack = await this.session.activateGenerated(key, drawing.data, name);
      if (!Number.isSafeInteger(ack.documentId) || ack.documentId <= 0)
        throw Error("Native CAD document was not confirmed");
      if (revision !== this.revision) return;
      const mapping =
        typeof requested === "function" ? requested(ack) : requested;
      if (this.documents.get(key) !== ack.documentId)
        this.selections.set(key, "");
      this.documents.set(key, ack.documentId);
      if (revision !== this.revision) return;
      const mappings = !mapping
        ? []
        : Array.isArray(mapping)
          ? mapping
          : [mapping];
      const layout = mappings[0]?.layout;
      if (mappings.some((m) => m.layout !== layout))
        throw Error("CAD selection spans multiple layouts");
      const handles = [...new Set(mappings.map((m) => m.handle))];
      const signature = signatureFor(handles, layout);
      if (focus || signature !== (this.selections.get(key) ?? "")) {
        await this.session.selectGenerated(
          handles,
          layout,
          ...(focus ? ([true] as const) : []),
        );
        if (revision !== this.revision) return;
        this.selections.set(key, signature);
      }
      this.readyKey = key;
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
}
