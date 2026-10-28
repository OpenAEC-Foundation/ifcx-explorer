import {
  mappedSelection,
  nativeSelection,
  CadDocumentController,
} from "./cad-state";
import { CadSessionPool } from "./cad-sessions";
import { prepareNativeCad, type NativeCadDocument } from "./native-cad";
import { label, type Project } from "./project";
// @ts-expect-error unmodified pinned MPL-2.0 bridge
import { createOcsSession } from "../vendor/ocs/ocs-messages.mjs";
type Entry = {
  frame: HTMLIFrameElement;
  session: any;
  controller: CadDocumentController;
};
export class CadPanel {
  private project?: Project;
  private visible = false;
  private serial = 0;
  private active = "";
  private sessions = new CadSessionPool<Entry>();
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
      '<div class="cad-toolbar"><strong>Open CAD Studio</strong><span class="cad-status" role="status"></span><button type="button" class="cad-expand" aria-pressed="false">Vergroten</button></div><div class="cad-stage"></div><p class="small muted">Studio opent het native IFCX-tekenbestand. Ieder tekenblad behoudt zijn eigen CAD-sessie. Bewerkingen worden niet teruggeschreven naar het IFCX-pakket.</p>';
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
    this.sessions.reset();
    this.project = undefined;
    this.active = "";
  }
  hide() {
    this.visible = false;
    this.active = "";
    this.serial++;
    this.sessions.hide();
    this.host.hidden = true;
    this.host.classList.remove("cad-expanded");
    const b = this.host.querySelector<HTMLButtonElement>(".cad-expand")!;
    b.textContent = "Vergroten";
    b.setAttribute("aria-pressed", "false");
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
    this.host.hidden = false;
    const key = sheet + ":" + source.sha256;
    if (this.active !== key) {
      this.sessions.hide();
      this.active = key;
    }
    const serial = ++this.serial;
    try {
      let cache = this.prepared.get(project);
      if (!cache) {
        cache = new Map();
        this.prepared.set(project, cache);
      }
      let preparing = cache.get(key);
      if (!preparing) {
        this.status.textContent = "Native IFCX-tekening controleren…";
        preparing = prepareNativeCad(source, project, sheet);
        cache.set(key, preparing);
        preparing.catch(() => cache!.delete(key));
      }
      const drawing = await preparing;
      if (serial !== this.serial) return;
      const entry = this.sessions.get(key, () => {
        this.status.textContent = "Open CAD Studio starten…";
        const frame = document.createElement("iframe");
        frame.title = "Open CAD Studio · " + label(project.nodes[sheet]);
        frame.className = "cad-frame";
        frame.hidden = true;
        frame.dataset.drawing = sheet;
        const session = createOcsSession(frame, crypto.randomUUID(), {
            timeoutMs: 240000,
          }),
          controller = new CadDocumentController(session);
        session.subscribeSelection((message: any) => {
          if (
            !this.visible ||
            this.project !== project ||
            !this.sessions.accepts(key) ||
            !Array.isArray(message.handles) ||
            message.handles.length !== 1
          )
            return;
          const id = nativeSelection(drawing, message.handles, message.layout);
          if (id) this.select(id);
        });
        frame.src = "/ocs/app/index.html";
        this.stage.append(frame);
        return { frame, session, controller };
      });
      this.sessions.show(key);
      await entry.controller.show(
        drawing,
        drawing.name,
        mappedSelection(drawing, project, selected, detail),
      );
      if (serial !== this.serial) return;
      this.sessions.ready(key);
      const losses = drawing.diagnostics.filter(
        (d) => d.action === "loss",
      ).length;
      this.status.textContent = `IFCX geopend · ${drawing.mappings.length} koppelingen${losses ? " · " + losses + " importmeldingen" : ""}`;
      this.status.title = drawing.diagnostics.map((d) => d.message).join("\n");
    } catch (e) {
      if (serial === this.serial)
        this.status.textContent = `IFCX-paneel: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
}
