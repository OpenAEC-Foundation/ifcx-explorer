import { getLanguage } from "../i18n/language";
import type { Studio, StudioFile } from "./adapters";
import type { StudioSession } from "./workspace";
const protocol = "openaec-ifcx-embedded";
const localized = (nl: string, en: string) =>
  getLanguage() === "en" ? en : nl;
const studioTheme = (theme: string) =>
  ["dark", "blueprint", "high-contrast-dark"].includes(theme)
    ? "dark"
    : "light";
const calcTheme = (theme: string) => theme;
export function createStudioFrame(
  host: HTMLElement,
  app: Studio,
  file: StudioFile,
  theme: string,
): StudioSession {
  if (app === "calc") return createCalc(host, file, theme);
  const frame = document.createElement("iframe"),
    token = crypto.randomUUID();
  frame.className = "studio-frame";
  frame.dataset.studio = app;
  frame.title =
    app === "planner" ? "Open Planner Studio" : "Open Pile Plan Studio";
  const url = new URL(`studios/${app}/index.html`, document.baseURI);
  url.hash = new URLSearchParams({
    "ifcx-embed": token,
    origin: location.origin,
  }).toString();
  let currentTheme = theme;
  let currentLanguage = getLanguage();
  let closed = false,
    loaded = false,
    serial = 0,
    resolveReady!: (s: string) => void,
    rejectReady!: (e: Error) => void;
  const pending = new Map<
    string,
    {
      resolve: (s: string) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  const ready = new Promise<string>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  void ready.catch(() => {});
  const send = (type: string, id: string, extra = {}) =>
    frame.contentWindow?.postMessage(
      { protocol, version: 1, token, app, type, id, ...extra },
      url.origin,
    );
  const initialize = () => {
    if (!closed && !loaded)
      send("init", "init", {
        file,
        theme: studioTheme(currentTheme),
        language: currentLanguage,
      });
  };
  const retry = setInterval(initialize, 250),
    timer = setTimeout(
      () =>
        rejectReady(
          Error(
            localized(
              "Studio gaf geen laadbevestiging.",
              "Studio did not confirm loading.",
            ),
          ),
        ),
      120000,
    );
  function receive(event: MessageEvent) {
    const m = event.data;
    if (
      closed ||
      event.source !== frame.contentWindow ||
      event.origin !== url.origin ||
      m?.protocol !== protocol ||
      m.version !== 1 ||
      m.token !== token ||
      m.app !== app
    )
      return;
    if (
      m.type === "loaded" &&
      m.id === "init" &&
      typeof m.summary === "string"
    ) {
      loaded = true;
      clearInterval(retry);
      clearTimeout(timer);
      resolveReady(m.summary);
      send("theme", "theme", { theme: studioTheme(currentTheme) });
    }
    if (m.type === "selected" && typeof m.summary === "string") {
      const p = pending.get(m.id);
      if (p) {
        clearTimeout(p.timer);
        pending.delete(m.id);
        p.resolve(m.summary);
      }
    }
    if (m.type === "error") {
      const error = Error(String(m.message));
      if (!loaded) {
        clearInterval(retry);
        clearTimeout(timer);
        rejectReady(error);
      }
      const p = pending.get(m.id);
      if (p) {
        clearTimeout(p.timer);
        pending.delete(m.id);
        p.reject(error);
      }
    }
    if (
      m.type === "exported" &&
      typeof m.contents === "string" &&
      m.contents.length <= 32000000
    ) {
      const p = pending.get(m.id);
      if (p) {
        clearTimeout(p.timer);
        pending.delete(m.id);
        p.resolve(m.contents);
      }
    }
  }
  window.addEventListener("message", receive);
  frame.addEventListener("load", initialize);
  frame.src = url.href;
  host.append(frame);
  return {
    ready,
    updateTheme(theme) {
      currentTheme = theme;
      if (loaded && !closed)
        send("theme", "theme", { theme: studioTheme(theme) });
    },
    updateLanguage(language) {
      currentLanguage = language;
      if (!closed) send("language", "language", { language });
    },
    async select(selection) {
      await ready;
      if (closed) throw Error(localized("Studio gesloten", "Studio closed"));
      return new Promise<string>((resolve, reject) => {
        const id = String(++serial),
          timer = setTimeout(() => {
            pending.delete(id);
            reject(
              Error(
                localized(
                  "Studio selectie verlopen",
                  "Studio selection timed out",
                ),
              ),
            );
          }, 15000);
        pending.set(id, { resolve, reject, timer });
        send("select", id, { selection });
      });
    },
    async exportFile() {
      await ready;
      if (closed) throw Error(localized("Studio gesloten", "Studio closed"));
      return new Promise<string>((resolve, reject) => {
        const id = String(++serial),
          timer = setTimeout(() => {
            pending.delete(id);
            reject(
              Error(
                localized("Studio export verlopen", "Studio export timed out"),
              ),
            );
          }, 60000);
        pending.set(id, { resolve, reject, timer });
        send("export", id);
      });
    },
    close() {
      if (closed) return;
      send("dispose", "dispose");
      closed = true;
      clearInterval(retry);
      clearTimeout(timer);
      rejectReady(Error(localized("Studio gesloten", "Studio closed")));
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(Error(localized("Studio gesloten", "Studio closed")));
      }
      pending.clear();
      window.removeEventListener("message", receive);
      frame.removeEventListener("load", initialize);
      frame.remove();
    },
  };
}
function createCalc(
  host: HTMLElement,
  file: StudioFile,
  theme: string,
): StudioSession {
  let closed = false,
    instance: any;
  let currentTheme = theme;
  let currentLanguage = getLanguage();
  const ready = (async () => {
    const url = new URL("studios/calc/isolated.js", document.baseURI);
    const api = await import(/* @vite-ignore */ url.href);
    if (closed) throw Error(localized("Studio gesloten", "Studio closed"));
    instance = api.mountIsolated(host, {
      src: new URL("studios/calc/index.html", document.baseURI).href,
      project: file.contents,
      fileName: file.name,
      lang: currentLanguage,
      theme: calcTheme(currentTheme),
      sample: false,
      timeout: 120000,
    });
    instance.iframe.className = "studio-frame";
    instance.iframe.dataset.studio = "calc";
    await instance.ready;
    if (closed) throw Error(localized("Studio gesloten", "Studio closed"));
    const read = JSON.parse(await instance.getProjectJson()),
      rows = read.items.filter((n: any) => n.rowType === "begrotingspost");
    const source = JSON.parse(file.contents),
      expected = source.items.filter(
        (n: any) => n.rowType === "begrotingspost",
      );
    if (
      rows.length !== expected.length ||
      rows.some(
        (n: any) =>
          !expected.some((s: any) => s.id === n.id && s.notes === n.notes),
      )
    )
      throw Error(
        localized(
          "Calc bevestigde niet het verwachte project",
          "Calc did not confirm the expected project",
        ),
      );
    return `${rows.length} posten geladen`;
  })();
  void ready.catch(() => {});
  return {
    ready,
    async select(selection) {
      await ready;
      if (closed) throw Error(localized("Studio gesloten", "Studio closed"));
      return instance.selectItems(selection);
    },
    async exportFile() {
      await ready;
      if (closed) throw Error(localized("Studio gesloten", "Studio closed"));
      return instance.getProjectJson();
    },
    updateLanguage(language) {
      currentLanguage = language;
      if (instance && !closed)
        void instance.update({ lang: language }).catch(() => {});
    },
    updateTheme(theme) {
      currentTheme = theme;
      if (instance && !closed)
        void instance.update({ theme: calcTheme(theme) }).catch(() => {});
    },
    close() {
      closed = true;
      instance?.unmount();
    },
  };
}
