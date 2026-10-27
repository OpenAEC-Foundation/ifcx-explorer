import {
  mappedSelection,
  nativeSelection,
  CadDocumentController,
} from "./cad-state";
import { prepareNativeCad, type NativeCadDocument } from "./native-cad";
import type { Project } from "./project";
// Unmodified pinned MPL-2.0 IFCCAD frame/selection bridge.
// @ts-expect-error vendored JavaScript ABI
import { createOcsSession } from "../vendor/ocs/ocs-messages.mjs";
export class CadPanel {
  private project?: Project;
  private session: any;
  private controller?: CadDocumentController;
  private frame?: HTMLIFrameElement;
  private active = "";
  private visible = false;
  private serial = 0;
  private prepared = new WeakMap<
    Project,
    Map<string, Promise<NativeCadDocument>>
  >();
  private status: HTMLElement;
  private stage: HTMLElement;
  constructor(
    private host: HTMLElement,
    private select: (path: string) => void,
  ) {
    host.innerHTML =
      '<div class="cad-toolbar"><strong>Open CAD Studio</strong><span class="cad-status" role="status"></span><button type="button" class="cad-expand">Vergroten</button></div><div class="cad-stage"></div><p class="small muted">Studio opent het native IFCX-tekenbestand. Bewerkingen blijven in deze CAD-sessie; ze worden niet teruggeschreven naar het IFCX-pakket.</p>';
    this.status = host.querySelector(".cad-status")!;
    this.stage = host.querySelector(".cad-stage")!;
    const button = host.querySelector<HTMLButtonElement>(".cad-expand")!;
    button.onclick = () => {
      const expanded = host.classList.toggle("cad-expanded");
      button.textContent = expanded ? "Verkleinen" : "Vergroten";
      button.setAttribute("aria-pressed", String(expanded));
    };
  }
  reset() {
    this.serial++;
    this.controller?.invalidate();
    this.session?.close();
    this.session = undefined;
    this.controller = undefined;
    this.frame?.remove();
    this.frame = undefined;
    this.project = undefined;
    this.active = "";
  }
  hide() {
    this.visible = false;
    this.active = "";
    this.serial++;
    this.controller?.invalidate();
    this.session?.setVisible(false);
    this.host.hidden = true;
    this.host.classList.remove("cad-expanded");
  }
  async show(
    project: Project,
    sheet: string,
    selected: string,
    detail: string,
  ) {
    const source = project.cadSources?.[sheet];
    if (!source?.rich) {
      this.hide();
      return;
    }
    if (this.project && this.project !== project) this.reset();
    this.project = project;
    this.visible = true;
    this.active = sheet;
    this.host.hidden = false;
    const serial = ++this.serial;
    try {
      let cache = this.prepared.get(project);
      if (!cache) {
        cache = new Map();
        this.prepared.set(project, cache);
      }
      const key = sheet + ":" + source.sha256;
      let preparing = cache.get(key);
      if (!preparing) {
        this.status.textContent = "Native IFCX-tekening controleren…";
        preparing = prepareNativeCad(source, project, sheet);
        cache.set(key, preparing);
        preparing.catch(() => cache!.delete(key));
      }
      const drawing = await preparing;
      if (serial !== this.serial) return;
      if (!this.frame) {
        this.status.textContent = "Open CAD Studio starten…";
        const frame = document.createElement("iframe");
        frame.title = "Open CAD Studio · native IFCX-beganegrondtekening";
        frame.className = "cad-frame";
        this.frame = frame;
        this.session = createOcsSession(frame, crypto.randomUUID());
        this.controller = new CadDocumentController(this.session);
        this.session.subscribeSelection((message: any) => {
          if (
            !this.visible ||
            this.project !== project ||
            this.active !== sheet ||
            message.handles.length !== 1
          )
            return;
          const id = nativeSelection(drawing, message.handles, message.layout);
          if (id) this.select(id);
        });
        frame.src = "/ocs/app/index.html";
        this.stage.append(frame);
      }
      this.session.setVisible(true);
      await this.controller!.show(
        drawing,
        drawing.name,
        mappedSelection(drawing, project, selected, detail),
      );
      if (serial === this.serial) {
        const losses = drawing.diagnostics.filter(
          (d) => d.action === "loss",
        ).length;
        this.status.textContent = `IFCX geopend · ${drawing.mappings.length} koppelingen${losses ? " · " + losses + " importmeldingen" : ""}`;
        this.status.title = drawing.diagnostics
          .map((d) => d.message)
          .join("\n");
      }
    } catch (e) {
      if (serial === this.serial)
        this.status.textContent = `IFCX-paneel: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
}
