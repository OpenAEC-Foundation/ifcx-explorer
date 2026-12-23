import { tr } from "./i18n";
import type { Project } from "./project";
import type { NativeCadSource } from "./native-cad";

type Transport = {
  onmessage: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  postMessage(message: any, transfer?: Transferable[]): void;
  terminate(): void;
};
const owners = new WeakMap<Project, ProjectLoader>();

/** One immutable package session. Its worker owns the original verified bytes. */
export class ProjectLoader {
  private worker: Transport;
  private closed = false;
  private started = false;
  private serial = 0;
  private project?: Project;
  private requests = new Map<
    number,
    {
      resolve: (value: string) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private sources = new Map<string, Promise<NativeCadSource>>();
  constructor(
    factory: () => Transport = () =>
      new Worker(new URL("./loader.worker.ts", import.meta.url), {
        type: "module",
      }),
  ) {
    this.worker = factory();
    this.worker.onmessage = (event) => {
      if (this.closed) return;
      const message = event.data,
        request = this.requests.get(message?.id);
      if (!request) return;
      this.requests.delete(message.id);
      clearTimeout(request.timer);
      if (typeof message.error === "string")
        request.reject(Error(tr(message.error)));
      else if (typeof message.json !== "string")
        request.reject(Error(tr("Ongeldig antwoord van de pakketlezer.")));
      else request.resolve(message.json);
    };
    this.worker.onerror = (event) =>
      this.close(Error(event.message || tr("Pakketlezer is gestopt.")));
  }
  private request(
    op: "load" | "source" | "prepared",
    payload: any,
    transfer: Transferable[] = [],
  ): Promise<string> {
    if (this.closed)
      return Promise.reject(Error(tr("Projectsessie is gesloten.")));
    const id = ++this.serial;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.requests.delete(id);
        reject(Error(tr("Pakketlezer antwoordde niet op tijd.")));
      }, 300000);
      this.requests.set(id, { resolve, reject, timer });
      try {
        this.worker.postMessage({ id, op, ...payload }, transfer);
      } catch (error) {
        clearTimeout(timer);
        this.requests.delete(id);
        reject(error);
      }
    });
  }
  async loadPrepared(): Promise<Project> {
    if (this.started) throw Error(tr("Projectsessie is al geladen."));
    this.started = true;
    const project: Project = JSON.parse(await this.request("prepared", {}));
    if (this.closed) throw Error(tr("Projectsessie is gesloten."));
    this.project = project;
    owners.set(project, this);
    return project;
  }
  async load(bytes: ArrayBuffer): Promise<Project> {
    if (this.started) throw Error(tr("Projectsessie is al geladen."));
    this.started = true;
    const project: Project = JSON.parse(
      await this.request("load", { bytes }, [bytes]),
    );
    // The loader leaves out what is empty; a node may only group others.
    for (const node of Object.values(project.nodes)) node.attributes ??= {};
    if (this.closed) throw Error(tr("Projectsessie is gesloten."));
    this.project = project;
    owners.set(project, this);
    return project;
  }
  source(sheet: string): Promise<NativeCadSource> {
    if (this.closed)
      return Promise.reject(Error(tr("Projectsessie is gesloten.")));
    const metadata = this.project?.cadSources?.[sheet];
    if (!metadata)
      return Promise.reject(Error(tr("Geen tekenbron in dit project.")));
    let source = this.sources.get(sheet);
    if (!source) {
      source = this.request("source", { sheet }).then((json) => {
        if (this.closed) throw Error(tr("Projectsessie is gesloten."));
        const value = JSON.parse(json);
        if (
          !value ||
          value.name !== metadata.name ||
          value.sha256 !== metadata.sha256 ||
          value.rich !== metadata.rich ||
          typeof value.data !== "string"
        )
          throw Error(tr("Tekenbron wijkt af van de gecontroleerde metadata."));
        return value as NativeCadSource;
      });
      this.sources.set(sheet, source);
      source.catch(() => this.sources.delete(sheet));
    }
    return source;
  }
  close(error = Error(tr("Projectsessie is gesloten."))) {
    if (this.closed) return;
    this.closed = true;
    this.worker.terminate();
    this.worker.onmessage = null;
    this.worker.onerror = null;
    if (this.project) owners.delete(this.project);
    for (const request of this.requests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.requests.clear();
    this.sources.clear();
  }
}

export async function projectCadSource(
  project: Project,
  sheet: string,
): Promise<NativeCadSource> {
  const owner = owners.get(project);
  if (owner) return owner.source(sheet);
  // Explicit compatibility for already materialized stateless projections.
  const source = project.cadSources?.[sheet];
  if (source && typeof source.data === "string")
    return source as NativeCadSource;
  throw Error(
    tr("De projectsessie voor deze tekenbron is gesloten of ontbreekt."),
  );
}
