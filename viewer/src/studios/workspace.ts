import type { Language } from "../i18n/language";
import type { Studio } from "./adapters";
export type StudioSession = {
  ready: Promise<string>;
  select(selection: import("./selection").StudioSelection): Promise<string>;
  close(): void;
  exportFile(): Promise<string>;
  updateTheme(theme: string): void;
  updateLanguage?(language: Language): void;
};
/** Instances own live native documents. Hiding a pane never destroys them. */
export class StudioWorkspace {
  private project?: object;
  private sessions = new Map<Studio, StudioSession>();
  get(
    project: object,
    app: Studio,
    create: () => StudioSession,
  ): StudioSession {
    if (this.project !== project) {
      this.reset();
      this.project = project;
    }
    let session = this.sessions.get(app);
    if (!session) {
      session = create();
      this.sessions.set(app, session);
    }
    return session;
  }
  forget(app: Studio, session: StudioSession) {
    if (this.sessions.get(app) === session) {
      this.sessions.delete(app);
      session.close();
    }
  }
  reset() {
    for (const session of this.sessions.values()) session.close();
    this.sessions.clear();
    this.project = undefined;
  }
  language(language: Language) {
    for (const session of this.sessions.values())
      session.updateLanguage?.(language);
  }
  theme(theme: string) {
    for (const session of this.sessions.values()) session.updateTheme(theme);
  }
}
