import { ui, uiText, tr, getLanguage } from "../i18n";
import type { Project } from "../project";
import {
  renderSelectionContext,
  type SelectionContext,
} from "../selection-context";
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
  private contexts = new Map<Studio, SelectionContext>();
  private renderContext(app: Studio, pane: HTMLElement) {
    const target = pane.querySelector<HTMLElement>("[data-studio-context]")!;
    const context = this.contexts.get(app);
    target.innerHTML =
      this.project && context
        ? renderSelectionContext(this.project, context)
        : "";
    target.hidden = !target.innerHTML;
  }
  private serial = 0;
  private panes = new Map<Studio, HTMLElement>();
  private messages = new Map<HTMLElement, () => string>();
  private setStatus(element: HTMLElement, make: () => string) {
    this.messages.set(element, make);
    element.textContent = make();
  }
  refreshLanguage() {
    this.workspace.language(getLanguage());
    for (const [element, make] of this.messages) element.textContent = make();
    for (const [app, pane] of this.panes) {
      this.renderContext(app, pane);
      pane.querySelector<HTMLElement>("[data-embedded-export]")!.textContent =
        tr("Studiobestand opslaan");
      pane.querySelector<HTMLElement>("[data-embedded-retry]")!.textContent =
        tr("Opnieuw proberen");
      pane.querySelector<HTMLElement>("[data-embedded-expand]")!.textContent =
        tr(
          this.host.classList.contains("studio-expanded")
            ? tr("Verkleinen")
            : tr("Vergroten"),
        );
      pane.querySelector<HTMLElement>("p.small.muted")!.textContent =
        (app === "pile"
          ? tr(
              "TESTPROJECT · draagkracht fictief; sonderingsplaatsing indicatief.",
            ) + " "
          : "") +
        tr(
          "Bewerkingen blijven in deze Studio-sessie. Het IFCX-pakket wordt niet automatisch aangepast.",
        );
    }
  }
  constructor(private host: HTMLElement) {}
  hide() {
    this.serial++;
    this.host.hidden = true;
    this.host.classList.remove("studio-expanded");
    this.host
      .querySelectorAll<HTMLButtonElement>("[data-embedded-expand]")
      .forEach((b) => (b.textContent = tr("Vergroten")));
  }
  reset() {
    this.hide();
    this.workspace.reset();
    this.panes.clear();
    this.messages.clear();
    this.files.clear();
    this.contexts.clear();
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
    origin?: string,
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
      pane.innerHTML = ui`<div class="studio-panel-toolbar"><strong>${names[app]}</strong><span class="embedded-status" role="status">Project laden…</span><button data-embedded-export>Studiobestand opslaan</button><button data-embedded-retry hidden>Opnieuw proberen</button><button data-embedded-expand>Vergroten</button></div><div data-studio-context hidden></div><div class="studio-stage"></div><p class="small muted">${app === "pile" ? uiText("TESTPROJECT · draagkracht fictief; sonderingsplaatsing indicatief. ") : ""}Bewerkingen blijven in deze Studio-sessie. Het IFCX-pakket wordt niet automatisch aangepast.</p>`;
      this.panes.set(app, pane);
      this.host.append(pane);
      this.setStatus(pane.querySelector<HTMLElement>(".embedded-status")!, () =>
        tr("Project laden…"),
      );
    }
    const status = pane.querySelector<HTMLElement>(".embedded-status")!,
      retry = pane.querySelector<HTMLButtonElement>("[data-embedded-retry]")!;
    if (selection) {
      this.setStatus(status, () => tr("Selectie laden…"));
      delete pane.dataset.selection;
      pane.querySelector<HTMLElement>("[data-studio-context]")!.hidden = true;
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
          )!.textContent = expanded ? tr("Verkleinen") : tr("Vergroten");
        };
      pane.querySelector<HTMLButtonElement>("[data-embedded-export]")!.onclick =
        async () => {
          try {
            downloadStudio({ ...file, contents: await session!.exportFile() });
          } catch (e) {
            this.setStatus(status, () => String(e));
          }
        };
      retry.onclick = () => {
        if (session) this.workspace.forget(app, session);
        pane!.querySelector(".studio-stage")!.replaceChildren();
        void this.show(app, project, selection);
      };
      const summary = await session.ready;
      if (serial !== this.serial) return;
      this.setStatus(status, () => ui`Project geladen · ${uiText(summary)}`);
      pane.dataset.loaded = "true";
      retry.hidden = true;
      if (!selection) this.renderContext(app, pane);
      if (selection) {
        try {
          const selected = await session.select(selection);
          if (serial !== this.serial) return;
          this.setStatus(status, () => ui`Geselecteerd · ${selected}`);
          pane.dataset.selection = JSON.stringify(selection);
          if (origin && project.nodes[origin])
            this.contexts.set(app, {
              object: origin,
              records: selection.ids,
              kind: app,
            });
          else this.contexts.delete(app);
          this.renderContext(app, pane);
          pane.scrollIntoView({ block: "nearest" });
        } catch (e) {
          if (serial === this.serial)
            this.setStatus(
              status,
              () => ui`Selectie niet beschikbaar: ${String(e)}`,
            );
        }
      }
    } catch (e) {
      if (serial !== this.serial) return;
      this.setStatus(status, () => ui`Openen mislukt: ${String(e)}`);
      retry.hidden = false;
      if (session) this.workspace.forget(app, session);
    }
  }
}
