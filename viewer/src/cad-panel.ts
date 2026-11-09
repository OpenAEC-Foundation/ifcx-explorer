import { ui, uiText, tr, referenceTitle } from "./i18n";
import { projectCadSource } from "./project-loader";
import { mappedSelections, nativeSelection } from "./cad-state";
import { CadWorkspaceController } from "./cad-sessions";
import {
  assertNativeCadSource,
  qualifyNativeCadImport,
  type NativeCadDocument,
  type NativeCadSource,
} from "./native-cad";
import { label, drawingTargets, type Project } from "./project";
import { renderSelectionContext } from "./selection-context";
// @ts-expect-error local MPL-2.0 bridge has no TypeScript declarations
import { createOcsSession } from "../vendor/ocs/ocs-messages.mjs";
type Drawing = {
  key: string;
  sheet: string;
  drawing: NativeCadDocument;
  documentId: number;
};
type Workspace = {
  frame: HTMLIFrameElement;
  session: any;
  controller: CadWorkspaceController;
};
export class CadPanel {
  private project?: Project;
  private visible = false;
  private opening = false;
  private serial = 0;
  private active = "";
  private workspace?: Workspace;
  private current?: Drawing;
  private drawings = new Map<string, Drawing>();
  private prepared = new WeakMap<
    Project,
    Map<string, Promise<NativeCadSource>>
  >();
  private backgroundGeneration = 0;
  private backgroundRunning = false;
  private warming = false;
  private warmProgress = { done: 0, total: 0, failed: 0 };
  private updateProgress() {
    const { done, total, failed } = this.warmProgress;
    this.host.dataset.preloaded = String(done);
    this.host.dataset.preloadTotal = String(total);
    this.host.dataset.preloadState = this.backgroundRunning
      ? "loading"
      : done === total && total > 0
        ? "ready"
        : "idle";
    const status = document.getElementById("cad-preload-status");
    if (status)
      status.textContent = total
        ? ui`Tekeningen voorbereid: ${done}/${total}${failed ? ui` · ${failed} niet voorbereid` : ""}`
        : "";
  }
  async preload(project: Project) {
    if (this.project && this.project !== project) this.reset();
    if (this.backgroundRunning) return;
    this.project = project;
    const generation = ++this.backgroundGeneration;
    const sheets = Object.keys(project.cadSources ?? {})
      .filter((s) => project.cadSources![s].rich)
      .sort((a, b) =>
        a === "/cad/d1" ? -1 : b === "/cad/d1" ? 1 : a.localeCompare(b),
      );
    this.backgroundRunning = true;
    this.warmProgress = { done: 0, total: sheets.length, failed: 0 };
    this.updateProgress();
    const valid = () =>
      generation === this.backgroundGeneration && this.project === project;
    for (const sheet of sheets) {
      while (valid() && (this.visible || this.opening || document.hidden))
        await new Promise((r) => setTimeout(r, 250));
      if (!valid()) return;
      const key = sheet + ":" + project.cadSources![sheet].sha256;
      try {
        if (!this.drawings.has(key)) {
          const bytes = await projectCadSource(project, sheet);
          if (!valid()) return;
          assertNativeCadSource(bytes, project, sheet);
          const workspace = this.getWorkspace(project);
          this.host.dataset.preloading = "true";
          this.host.inert = !this.visible;
          this.warming = true;
          const opened = await workspace.controller.preload(
            key,
            bytes,
            bytes.name,
            () => valid() && !this.visible && !this.opening && !document.hidden,
            (ack) => {
              if (!valid()) return;
              const drawing = qualifyNativeCadImport(
                bytes,
                project,
                sheet,
                ack.ifcxImport,
              );
              this.drawings.set(key, {
                key,
                sheet,
                drawing,
                documentId: ack.documentId,
              });
              performance.mark("ifcx:cad-preloaded:" + sheet);
            },
          );
          if (!valid()) return;
          if (!opened) {
            sheets.push(sheet);
            continue;
          }
        }
        this.warmProgress.done++;
      } catch (error) {
        if (!valid()) return;
        this.warmProgress.failed++;
        console.warn("CAD background import", sheet, error);
      } finally {
        if (valid()) {
          this.warming = false;
          delete this.host.dataset.preloading;
          this.host.inert = false;
          this.updateProgress();
        }
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!valid()) return;
    this.backgroundRunning = false;
    this.updateProgress();
    performance.mark("ifcx:cad-preload-complete");
  }
  private context?: { project: Project; selected: string; sheet: string };
  clearContext() {
    this.context = undefined;
    const target = this.host.querySelector<HTMLElement>("[data-cad-context]")!;
    target.hidden = true;
    target.innerHTML = "";
  }
  setContext(project: Project, selected: string, sheet: string) {
    this.context = { project, selected, sheet };
    const target = this.host.querySelector<HTMLElement>("[data-cad-context]")!;
    const linked = drawingTargets(project, selected).some(
      (t) => t.sheet === sheet,
    );
    target.innerHTML = linked
      ? renderSelectionContext(project, {
          object: selected,
          records: [sheet],
          kind: "drawing",
        })
      : "";
    target.hidden = !target.innerHTML;
  }
  private status: HTMLElement;
  private stage: HTMLElement;
  private statusMessage: () => string = () => "";
  private setStatus(make: () => string) {
    this.statusMessage = make;
    this.status.textContent = make();
  }
  refreshLanguage() {
    if (this.context)
      this.setContext(
        this.context.project,
        this.context.selected,
        this.context.sheet,
      );
    this.updateProgress();
    this.host.querySelector<HTMLButtonElement>(".cad-expand")!.textContent = tr(
      this.host.classList.contains("cad-expanded")
        ? tr("Verkleinen")
        : tr("Vergroten"),
    );
    this.host.querySelector<HTMLElement>("p.small.muted")!.textContent = tr(
      "Eén blijvende Studio-werkruimte met meerdere tekenbladen. Documenten, zoomstand en bewerkingen blijven bij het wisselen behouden. Bewerkingen worden niet teruggeschreven naar het IFCX-pakket.",
    );
    this.status.textContent = this.statusMessage();
    if (this.current && this.workspace && this.project)
      this.workspace.frame.title =
        "Open CAD Studio · " +
        referenceTitle(label(this.project.nodes[this.current.sheet]));
  }
  constructor(
    private host: HTMLElement,
    private select: (path: string, fromCad?: boolean) => void,
    private activateSheet: (sheet: string) => void = () => {},
  ) {
    host.innerHTML = uiText(
      '<div class="cad-toolbar"><strong>Open CAD Studio</strong><span class="cad-status" role="status"></span><button type="button" class="cad-expand" aria-pressed="false">Vergroten</button></div><div data-cad-context hidden></div><div class="cad-stage"></div><p class="small muted">Eén blijvende Studio-werkruimte met meerdere tekenbladen. Documenten, zoomstand en bewerkingen blijven bij het wisselen behouden. Bewerkingen worden niet teruggeschreven naar het IFCX-pakket.</p>',
    );
    this.status = host.querySelector(".cad-status")!;
    this.stage = host.querySelector(".cad-stage")!;
    const button = host.querySelector<HTMLButtonElement>(".cad-expand")!;
    button.onclick = () => {
      const expanded = host.classList.toggle("cad-expanded");
      button.textContent = expanded ? tr("Verkleinen") : tr("Vergroten");
      button.setAttribute("aria-pressed", String(expanded));
    };
  }
  reset() {
    this.clearContext();
    this.backgroundGeneration++;
    this.backgroundRunning = false;
    this.warming = false;
    this.warmProgress = { done: 0, total: 0, failed: 0 };
    this.updateProgress();
    delete this.host.dataset.preloading;
    this.host.inert = false;
    this.serial++;
    this.opening = false;
    this.workspace?.controller.invalidate();
    this.workspace?.session.close();
    this.workspace?.frame.remove();
    this.workspace = undefined;
    this.current = undefined;
    this.drawings.clear();
    this.project = undefined;
    this.active = "";
  }
  hide() {
    this.visible = false;
    this.opening = false;
    this.active = "";
    this.serial++;
    this.workspace?.controller.invalidate();
    this.workspace?.session.setVisible(false);
    this.host.hidden = true;
    this.host.classList.remove("cad-expanded");
    const b = this.host.querySelector<HTMLButtonElement>(".cad-expand")!;
    b.textContent = tr("Vergroten");
    b.setAttribute("aria-pressed", "false");
  }
  private display(value: Drawing) {
    const { drawing, sheet } = value,
      frame = this.workspace!.frame;
    frame.dataset.drawing = sheet;
    frame.title =
      "Open CAD Studio · " + referenceTitle(label(this.project!.nodes[sheet]));
    const losses = drawing.diagnostics.filter(
      (d) => d.action === "loss",
    ).length;
    this.setStatus(
      () =>
        ui`IFCX geopend · ${drawing.mappings.length} koppelingen${losses ? " · " + losses + uiText(" importmeldingen") : ""}`,
    );
    this.status.title = drawing.diagnostics.map((d) => d.message).join("\n");
  }
  private adoptDrawing(
    value: Drawing,
    documentId: number,
    handles: string[],
    layout: string,
  ) {
    this.clearContext();
    this.serial++;
    this.active = value.key;
    this.current = value;
    this.workspace!.controller.adopt(value.key, documentId, handles, layout);
    this.display(value);
    this.activateSheet(value.sheet);
  }
  private getWorkspace(project: Project): Workspace {
    if (this.workspace) return this.workspace;
    const frame = document.createElement("iframe");
    frame.title = "Open CAD Studio";
    frame.className = "cad-frame";
    const session = createOcsSession(frame, crypto.randomUUID(), {
        timeoutMs: 240000,
      }),
      workspace = {
        frame,
        session,
        controller: new CadWorkspaceController(session),
      };
    this.workspace = workspace;
    session.subscribeSelection((message: any) => {
      let current = this.current;
      if (
        !this.visible ||
        this.project !== project ||
        !current ||
        !Array.isArray(message.handles) ||
        message.handles.length !== 1 ||
        typeof message.handles[0] !== "string" ||
        typeof message.layout !== "string"
      )
        return;
      if (!workspace.controller.accepts(current.key, message.documentId)) {
        if (this.opening || this.warming) return;
        const key = workspace.controller.keyForDocument(message.documentId);
        const known = key ? this.drawings.get(key) : undefined;
        if (!known || known.documentId !== message.documentId) return;
        current = known;
        this.adoptDrawing(
          known,
          message.documentId,
          message.handles,
          message.layout,
        );
      }
      const id = nativeSelection(
        current.drawing,
        message.handles,
        message.layout,
      );
      if (id) {
        // The native selection is already applied. Remember it before updating
        // the host so its echo cannot restore Model after a user chose Paper.
        workspace.controller.adopt(
          current.key,
          message.documentId,
          message.handles,
          message.layout,
        );
        this.select(id, true);
      }
    });
    session.subscribeDocumentActivation((message: any) => {
      const previous = this.current;
      if (
        !this.visible ||
        this.project !== project ||
        !previous ||
        this.opening ||
        this.warming
      )
        return;
      const next = this.drawings.get(message.key);
      if (!next || next.documentId !== message.documentId) {
        workspace.controller.invalidate();
        return;
      }
      const handles =
          Array.isArray(message.handles) &&
          message.handles.every(
            (h: unknown) =>
              typeof h === "string" && /^[0-9a-f]{1,16}$/i.test(h),
          )
            ? message.handles
            : [],
        layout = typeof message.layout === "string" ? message.layout : "Model";
      this.adoptDrawing(next, message.documentId, handles, layout);
      const id = nativeSelection(next.drawing, handles, layout);
      if (id) this.select(id, true);
    });
    frame.src = "/ocs/app/index.html";
    this.stage.append(frame);
    void session.ready
      .then(() => performance.mark("ifcx:ocs-ready"))
      .catch(() => {});
    return workspace;
  }
  async show(
    project: Project,
    sheet: string,
    selected: string,
    detail: string,
    focus = false,
  ) {
    const source = project.cadSources?.[sheet];
    if (!source?.rich) {
      this.hide();
      return;
    }
    if (this.project && this.project !== project) this.reset();
    this.project = project;
    this.clearContext();
    this.visible = true;
    this.host.inert = false;
    this.host.hidden = false;
    const key = sheet + ":" + source.sha256;
    if (this.active !== key) {
      this.workspace?.controller.invalidate();
      this.active = key;
      this.setStatus(() => tr("IFCX-tekening openen…"));
    }
    const serial = ++this.serial;
    this.opening = true;
    this.workspace?.controller.invalidate();
    try {
      const workspace = this.getWorkspace(project);
      workspace.session.setVisible(true);
      let cache = this.prepared.get(project);
      if (!cache) {
        cache = new Map();
        this.prepared.set(project, cache);
      }
      let preparing = cache.get(key);
      if (!preparing) {
        this.setStatus(() => tr("Tekenbestand ophalen…"));
        preparing = projectCadSource(project, sheet);
        cache.set(key, preparing);
        preparing.catch(() => cache!.delete(key));
      }
      const bytes = await preparing;
      if (serial !== this.serial) return;
      assertNativeCadSource(bytes, project, sheet);
      this.setStatus(() => tr("Tekening in Studio openen…"));
      let hasMappings = false;
      await workspace.controller.show(
        key,
        bytes,
        bytes.name,
        (ack) => {
          if (serial !== this.serial) return;
          let value = this.drawings.get(key);
          if (!value || value.documentId !== ack.documentId) {
            const drawing = qualifyNativeCadImport(
              bytes,
              project,
              sheet,
              ack.ifcxImport,
            );
            value = { key, sheet, drawing, documentId: ack.documentId };
            this.drawings.set(key, value);
          }
          this.current = value;
          const mappings = mappedSelections(
            value.drawing,
            project,
            selected,
            detail,
          );
          if (focus && !mappings.length)
            throw Error(
              tr(
                "Geen selecteerbare CAD-objecten voor dit bouwdeel op dit blad.",
              ),
            );
          hasMappings = mappings.length > 0;
          return mappings;
        },
        focus,
      );
      if (serial !== this.serial) return;
      if (this.current?.key !== key)
        throw Error(tr("Studio-document is niet bevestigd."));
      this.display(this.current);
      if (hasMappings) this.setContext(project, selected, sheet);
    } catch (error) {
      if (serial === this.serial)
        this.setStatus(
          () =>
            ui`IFCX-paneel: ${error instanceof Error ? error.message : String(error)}`,
        );
    } finally {
      if (serial === this.serial) this.opening = false;
    }
  }
}
