import type { CadDocument, Mapping } from "./cad-state";
export type WorkspaceAck = {documentId: number; ifcxImport?: unknown};
type WorkspaceSession = {
  activateGenerated(
    key: string,
    data: string,
    name: string,
  ): Promise<WorkspaceAck>;
  selectGenerated(handles: string[], layout?: string): Promise<unknown>;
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
    this.selections.set(
      key,
      handles.length === 1
        ? layout + ":" + handles[0].toUpperCase().replace(/^0+(?=[0-9A-F])/, "")
        : "",
    );
    this.readyKey = key;
  }
  show(
    key: string,
    drawing: Pick<CadDocument, "data" | "sha256">,
    name: string,
    requested?: Mapping | ((ack: WorkspaceAck) => Mapping | undefined),
  ): Promise<void> {
    const revision = ++this.revision;
    this.readyKey = "";
    const operation = this.queue.then(async () => {
      if (revision !== this.revision) return;
      const ack = await this.session.activateGenerated(key, drawing.data, name);
      if (!Number.isSafeInteger(ack.documentId) || ack.documentId <= 0)
        throw Error("Native CAD document was not confirmed");
      if (revision !== this.revision) return;
      const mapping = typeof requested === "function" ? requested(ack) : requested;
      if (this.documents.get(key) !== ack.documentId)
        this.selections.set(key, "");
      this.documents.set(key, ack.documentId);
      if (revision !== this.revision) return;
      const signature = mapping ? mapping.layout + ":" + mapping.handle : "";
      if (signature !== (this.selections.get(key) ?? "")) {
        await this.session.selectGenerated(
          mapping ? [mapping.handle] : [],
          mapping?.layout,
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
