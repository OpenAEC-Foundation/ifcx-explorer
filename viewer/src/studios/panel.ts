import type { Project } from "../project";
import { studioFile, type Studio, type StudioFile } from "./adapters";
import { StudioWorkspace, type StudioSession } from "./workspace";
import { createStudioFrame } from "./frame";
import { downloadStudio } from "./opener";
const names = {
  calc: "Open Calc Studio",
  planner: "Open Planner Studio",
  pile: "Open Pile Plan Studio",
};
export class StudioPanels {
  private workspace = new StudioWorkspace();
  private project?: Project;
  private files = new Map<Studio, StudioFile>();
  private serial = 0;
  private panes = new Map<Studio, HTMLElement>();
  constructor(private host: HTMLElement) {}
  hide() {
    this.serial++;
    this.host.hidden = true;
    this.host.classList.remove("studio-expanded");
    this.host
      .querySelectorAll<HTMLButtonElement>("[data-embedded-expand]")
      .forEach((b) => (b.textContent = "Vergroten"));
  }
  reset() {
    this.hide();
    this.workspace.reset();
    this.panes.clear();
    this.files.clear();
    this.project = undefined;
    this.host.replaceChildren();
  }
  theme(theme: string) {
    this.workspace.theme(theme);
  }
  async show(
    app: Studio,
    project: Project,
    selection?: import("./selection").StudioSelection,
  ) {
    if (this.project !== project) {
      this.reset();
      this.project = project;
    }
    const serial = ++this.serial;
    this.host.hidden = false;
    for (const [id, pane] of this.panes) pane.hidden = id !== app;
    let pane = this.panes.get(app);
    if (!pane) {
      pane = document.createElement("section");
      pane.dataset.studioPane = app;
      pane.innerHTML = `<div class="studio-panel-toolbar"><strong>${names[app]}</strong><span class="embedded-status" role="status">Project laden…</span><button data-embedded-export>Studiobestand opslaan</button><button data-embedded-retry hidden>Opnieuw proberen</button><button data-embedded-expand>Vergroten</button></div><div class="studio-stage"></div><p class="small muted">${app === "pile" ? "TESTPROJECT · draagkracht fictief; sonderingsplaatsing indicatief. " : ""}Bewerkingen blijven in deze Studio-sessie. Het IFCX-pakket wordt niet automatisch aangepast.</p>`;
      this.panes.set(app, pane);
      this.host.append(pane);
    }
    const status = pane.querySelector<HTMLElement>(".embedded-status")!,
      retry = pane.querySelector<HTMLButtonElement>("[data-embedded-retry]")!;
    if (selection) {
      status.textContent = "Selectie laden…";
      delete pane.dataset.selection;
    }
    let session: StudioSession | undefined;
    try {
      const file = this.files.get(app) ?? studioFile(app, project);
      this.files.set(app, file);
      session = this.workspace.get(project, app, () =>
        createStudioFrame(
          pane!.querySelector(".studio-stage")!,
          app,
          file,
          document.documentElement.dataset.oaTheme ?? "light",
        ),
      );
      pane.querySelector<HTMLButtonElement>("[data-embedded-expand]")!.onclick =
        () => {
          const expanded = this.host.classList.toggle("studio-expanded");
          pane!.querySelector<HTMLButtonElement>(
            "[data-embedded-expand]",
          )!.textContent = expanded ? "Verkleinen" : "Vergroten";
        };
      pane.querySelector<HTMLButtonElement>("[data-embedded-export]")!.onclick =
        async () => {
          try {
            downloadStudio({ ...file, contents: await session!.exportFile() });
          } catch (e) {
            status.textContent = String(e);
          }
        };
      retry.onclick = () => {
        if (session) this.workspace.forget(app, session);
        pane!.querySelector(".studio-stage")!.replaceChildren();
        void this.show(app, project, selection);
      };
      const summary = await session.ready;
      if (serial !== this.serial) return;
      status.textContent = `Project geladen · ${summary}`;
      pane.dataset.loaded = "true";
      retry.hidden = true;
      if (selection) {
        try {
          const selected = await session.select(selection);
          if (serial !== this.serial) return;
          status.textContent = `Geselecteerd · ${selected}`;
          pane.dataset.selection = JSON.stringify(selection);
          pane.scrollIntoView({ block: "nearest" });
        } catch (e) {
          if (serial === this.serial)
            status.textContent = `Selectie niet beschikbaar: ${String(e)}`;
        }
      }
    } catch (e) {
      if (serial !== this.serial) return;
      status.textContent = `Openen mislukt: ${String(e)}`;
      retry.hidden = false;
      if (session) this.workspace.forget(app, session);
    }
  }
}
